// Spreadsheet mechanics shared by every grid: moving formulas, fill series, $ toggling and TSV.
// Pure functions, so they are easy to test.
const colIndex = (l: string) => [...l.toUpperCase()].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
const colName = (c: number) => { let s = "", n = c + 1; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
const toAddr = (c: number, r: number) => `${colName(c)}${r + 1}`;

const REF = /(?<![A-Za-z0-9_.])('[^']*'!|[A-Za-z_][\w.]*!)?(\$?)([A-Z]{1,2})(\$?)(\d{1,4})(?![\w(])/g;

// Shift relative references by (dr, dc), as Excel does on copy and fill. $ parts stay fixed.
// Text inside double quotes is left alone; a reference pushed off the sheet becomes #REF!.
export function shiftFormula(src: string, dr: number, dc: number): string {
  if (!src.startsWith("=") || (!dr && !dc)) return src;
  return src.split(/("[^"]*")/).map((part, i) => i % 2 ? part : part.replace(REF, (m, sheet = "", ca, col, ra, row) => {
    const c = ca ? colIndex(col) : colIndex(col) + dc, r = ra ? Number(row) - 1 : Number(row) - 1 + dr;
    if (c < 0 || r < 0) return "#REF!";
    const a = toAddr(c, r), letters = a.match(/^[A-Z]+/)![0];
    return `${sheet}${ca}${letters}${ra}${r + 1}`;
  })).join("");
}

// F4 cycles the reference at the caret: A1 -> $A$1 -> A$1 -> $A1 -> A1.
export function toggleAbs(src: string, caret: number): { text: string; caret: number } {
  const re = /(\$?)([A-Z]{1,2})(\$?)(\d{1,4})/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const s = m.index, e = s + m[0].length;
    if (caret < s || caret > e) continue;
    const [, a, col, b, row] = m;
    const next = !a && !b ? `$${col}$${row}` : a && b ? `${col}$${row}` : !a && b ? `$${col}${row}` : `${col}${row}`;
    return { text: src.slice(0, s) + next + src.slice(e), caret: s + next.length };
  }
  return { text: src, caret };
}

const num = (s: string) => (/^\s*[-+]?\d[\d,]*\.?\d*(e[-+]?\d+)?\s*$/i.test(s) ? Number(s.replace(/,/g, "")) : null);

// Values for `n` new cells that continue `src` (cells in the drag direction). Two or more numbers
// make a linear series; formulas shift by their distance from the source cell they repeat; text
// and single numbers repeat. `step` is (dr, dc) per cell.
export function fillSeries(src: string[], n: number, step: [number, number]): string[] {
  const nums = src.map(num);
  const linear = src.length >= 2 && nums.every((v) => v !== null);
  const d = linear ? ((nums[nums.length - 1] as number) - (nums[0] as number)) / (src.length - 1) : 0;
  const round = (v: number) => String(Math.round(v * 1e10) / 1e10);
  return Array.from({ length: n }, (_, i) => {
    if (linear) return round((nums[nums.length - 1] as number) + d * (i + 1));
    const k = i % src.length, times = Math.floor(i / src.length) + 1, off = times * src.length;
    return shiftFormula(src[k], step[0] * off, step[1] * off);
  });
}

// Tab-separated text from a block of raw strings, and back. Quoted cells may contain tabs or newlines.
export const toTSVBlock = (rows: string[][]) => rows.map((r) => r.map((v) => (/[\t\n"]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join("\t")).join("\n");
export function parseTSV(text: string): string[][] {
  const out: string[][] = [[]]; let cur = "", q = false;
  const t = text.replace(/\r\n?/g, "\n").replace(/\n$/, "");
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) { if (ch === '"' && t[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; continue; }
    if (ch === '"' && cur === "") q = true;
    else if (ch === "\t") { out[out.length - 1].push(cur); cur = ""; }
    else if (ch === "\n") { out[out.length - 1].push(cur); cur = ""; out.push([]); }
    else cur += ch;
  }
  out[out.length - 1].push(cur);
  return out;
}

// Numbers in a selection, for the status bar: Sum, Average, Count, Min, Max.
export function stats(values: (number | null)[]) {
  const n = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (!n.length) return null;
  const sum = n.reduce((a, b) => a + b, 0);
  return { sum, avg: sum / n.length, count: n.length, min: Math.min(...n), max: Math.max(...n) };
}
