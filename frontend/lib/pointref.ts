// Excel-style "point mode": while typing a formula, clicking or arrowing to a cell inserts its
// reference at the caret. Clicking again replaces the reference just inserted; dragging or
// shift-clicking turns it into a range. Pure functions so the rules can be tested on their own.
// kept dependency-free (same rules as lib/formula.ts) so the test runs under plain node
const colIndex = (l: string) => { let n = 0; for (const ch of l) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };
const toAddr = (col: number, row: number) => { let s = "", n = col; do { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1; } while (n >= 0); return `${s}${row + 1}`; };

export type Span = { start: number; end: number };
export type Pt = { r: number; c: number };

// a reference may go here: right after "=", an operator, "(", "," or ":"
const AFTER_OP = /[=+\-*/^(,:<>&]\s*$/;

export function canPoint(text: string, caret: number, last: Span | null): boolean {
  if (!text.startsWith("=")) return false;
  if (last && caret === last.end && last.end <= text.length) return true;
  return AFTER_OP.test(text.slice(0, caret));
}

export function refText(a: Pt, b?: Pt): string {
  if (!b || (a.r === b.r && a.c === b.c)) return toAddr(a.c, a.r);
  const r1 = Math.min(a.r, b.r), r2 = Math.max(a.r, b.r), c1 = Math.min(a.c, b.c), c2 = Math.max(a.c, b.c);
  return `${toAddr(c1, r1)}:${toAddr(c2, r2)}`;
}

// insert at the caret, or replace the reference inserted last when the caret still sits after it
export function insertRef(text: string, caret: number, ref: string, last: Span | null): { text: string; span: Span } {
  const replace = last && caret === last.end && last.end <= text.length;
  const start = replace ? last.start : caret;
  const end = replace ? last.end : caret;
  return { text: text.slice(0, start) + ref + text.slice(end), span: { start, end: start + ref.length } };
}

export type Ref = { r1: number; c1: number; r2: number; c2: number; color: number; at: number; len: number };

// references in a formula, each with a colour index, for outlining them on the grid
export function findRefs(text: string): Ref[] {
  if (!text.startsWith("=")) return [];
  const out: Ref[] = [];
  const seen = new Map<string, number>();
  // skip anything inside quotes and refs to other sheets ('Sheet'!A1 or Sheet!A1)
  const clean = text.replace(/"[^"]*"/g, (m) => " ".repeat(m.length));
  const rx = /(^|[^A-Za-z0-9_!$'.])\$?([A-Z]{1,2})\$?(\d{1,4})(?::\$?([A-Z]{1,2})\$?(\d{1,4}))?(?![A-Za-z0-9_(])/g;
  let m: RegExpExecArray | null;
  while ((m = rx.exec(clean))) {
    const a = { c: colIndex(m[2]), r: Number(m[3]) - 1 };
    const b = m[4] ? { c: colIndex(m[4]), r: Number(m[5]) - 1 } : a;
    if (a.r < 0 || b.r < 0) continue;
    const ref = { r1: Math.min(a.r, b.r), c1: Math.min(a.c, b.c), r2: Math.max(a.r, b.r), c2: Math.max(a.c, b.c) };
    const key = `${ref.r1},${ref.c1},${ref.r2},${ref.c2}`;
    if (!seen.has(key)) seen.set(key, seen.size % 6);
    const at = m.index + m[1].length;
    out.push({ ...ref, color: seen.get(key)!, at, len: m[0].length - m[1].length });
  }
  return out;
}
