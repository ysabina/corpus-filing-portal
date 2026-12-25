// Spreadsheet formula engine: tokenizer, Pratt parser and evaluator with cycle detection.
// Supports cell refs (A1, $A$1, 'Sheet name'!A1), ranges (A1:B3), + - * / ^ & %, comparisons,
// and SUM AVERAGE MIN MAX COUNT ABS ROUND POWER SQRT LN LOG EXP IF AND OR NOT NPV IRR PV FV PMT.

export type ErrVal = { err: string };
export type Val = number | string | boolean | null | ErrVal;
export const isErr = (v: unknown): v is ErrVal => typeof v === "object" && v !== null && "err" in v;

type Tok = { t: "num" | "str" | "ref" | "fn" | "op" | "(" | ")" | "," | ":"; v: string };
type Node =
  | { k: "num"; v: number } | { k: "str"; v: string }
  | { k: "ref"; sheet: string | null; col: number; row: number }
  | { k: "range"; sheet: string | null; c1: number; r1: number; c2: number; r2: number }
  | { k: "un"; op: string; a: Node } | { k: "pct"; a: Node }
  | { k: "bin"; op: string; a: Node; b: Node } | { k: "call"; name: string; args: Node[] };

export function colIndex(letters: string): number {
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}
export function parseAddr(a: string): { col: number; row: number } | null {
  const m = /^\$?([A-Z]{1,2})\$?(\d{1,4})$/.exec(a.toUpperCase());
  return m ? { col: colIndex(m[1]), row: Number(m[2]) - 1 } : null;
}
function letters(i: number): string {
  let s = "", n = i;
  do { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1; } while (n >= 0);
  return s;
}
export const toAddr = (col: number, row: number) => `${letters(col)}${row + 1}`;

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.]/.test(c)) {
      const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(src.slice(i))!;
      out.push({ t: "num", v: m[0] }); i += m[0].length; continue;
    }
    if (c === '"') {
      const j = src.indexOf('"', i + 1);
      if (j < 0) throw new Error("#VALUE!");
      out.push({ t: "str", v: src.slice(i + 1, j) }); i = j + 1; continue;
    }
    if (c === "'") {
      const j = src.indexOf("'", i + 1);
      const m = j > 0 ? /^!(\$?[A-Z]{1,2}\$?\d{1,4})/i.exec(src.slice(j + 1)) : null;
      if (!m) throw new Error("#REF!");
      out.push({ t: "ref", v: `${src.slice(i + 1, j)}!${m[1].toUpperCase()}` }); i = j + 1 + m[0].length; continue;
    }
    const w = /^[A-Za-z_$][A-Za-z0-9_.$]*/.exec(src.slice(i));
    if (w) {
      const word = w[0];
      const after = src.slice(i + word.length);
      if (after.startsWith("!")) {
        const m = /^!(\$?[A-Z]{1,2}\$?\d{1,4})/i.exec(after);
        if (!m) throw new Error("#REF!");
        out.push({ t: "ref", v: `${word}!${m[1].toUpperCase()}` }); i += word.length + m[0].length; continue;
      }
      if (/^\s*\(/.test(after)) { out.push({ t: "fn", v: word.toUpperCase() }); i += word.length; continue; }
      if (/^\$?[A-Z]{1,2}\$?\d{1,4}$/i.test(word)) { out.push({ t: "ref", v: word.toUpperCase() }); i += word.length; continue; }
      if (/^(TRUE|FALSE)$/i.test(word)) { out.push({ t: "num", v: word.toUpperCase() === "TRUE" ? "1" : "0" }); i += word.length; continue; }
      throw new Error("#NAME?");
    }
    const two = src.slice(i, i + 2);
    if (["<=", ">=", "<>"].includes(two)) { out.push({ t: "op", v: two }); i += 2; continue; }
    if ("+-*/^&=<>%".includes(c)) { out.push({ t: "op", v: c }); i++; continue; }
    if (c === "(" || c === ")" || c === "," || c === ":") { out.push({ t: c, v: c }); i++; continue; }
    throw new Error("#VALUE!");
  }
  return out;
}

const BIN: Record<string, number> = { "=": 1, "<>": 1, "<": 1, ">": 1, "<=": 1, ">=": 1, "&": 2, "+": 3, "-": 3, "*": 4, "/": 4, "^": 5 };

function parse(src: string): Node {
  const toks = tokenize(src);
  let p = 0;
  const peek = () => toks[p];
  const next = () => toks[p++];
  const refNode = (v: string): { sheet: string | null; col: number; row: number } => {
    const bang = v.lastIndexOf("!");
    const sheet = bang >= 0 ? v.slice(0, bang) : null;
    const a = parseAddr(bang >= 0 ? v.slice(bang + 1) : v);
    if (!a) throw new Error("#REF!");
    return { sheet, ...a };
  };
  function primary(): Node {
    const t = next();
    if (!t) throw new Error("#VALUE!");
    if (t.t === "num") return { k: "num", v: Number(t.v) };
    if (t.t === "str") return { k: "str", v: t.v };
    if (t.t === "op" && (t.v === "-" || t.v === "+")) return { k: "un", op: t.v, a: postfix(primary()) };
    if (t.t === "(") { const e = expr(0); if (next()?.t !== ")") throw new Error("#VALUE!"); return e; }
    if (t.t === "ref") {
      const a = refNode(t.v);
      if (peek()?.t === ":") {
        next();
        const t2 = next();
        if (t2?.t !== "ref") throw new Error("#REF!");
        const b = refNode(t2.v);
        return { k: "range", sheet: a.sheet, c1: Math.min(a.col, b.col), r1: Math.min(a.row, b.row), c2: Math.max(a.col, b.col), r2: Math.max(a.row, b.row) };
      }
      return { k: "ref", ...a };
    }
    if (t.t === "fn") {
      next(); // (
      const args: Node[] = [];
      if (peek()?.t !== ")") {
        args.push(expr(0));
        while (peek()?.t === ",") { next(); args.push(expr(0)); }
      }
      if (next()?.t !== ")") throw new Error("#VALUE!");
      return { k: "call", name: t.v, args };
    }
    throw new Error("#VALUE!");
  }
  function postfix(n: Node): Node {
    while (peek()?.t === "op" && peek().v === "%") { next(); n = { k: "pct", a: n }; }
    return n;
  }
  function expr(minPrec: number): Node {
    let left = postfix(primary());
    for (;;) {
      const t = peek();
      if (!t || t.t !== "op" || !(t.v in BIN)) break;
      const prec = BIN[t.v];
      if (prec < minPrec) break;
      next();
      const right = expr(t.v === "^" ? prec : prec + 1);
      left = { k: "bin", op: t.v, a: left, b: right };
    }
    return left;
  }
  const e = expr(0);
  if (p !== toks.length) throw new Error("#VALUE!");
  return e;
}

export type Resolver = { raw: (sheet: string | null, addr: string) => string | undefined; base: (sheet: string | null, addr: string) => Val | undefined };

const num = (v: Val): number | ErrVal => {
  if (isErr(v)) return v;
  if (v === null || v === "") return 0;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "number") return v;
  const x = Number(v);
  return Number.isNaN(x) ? { err: "#VALUE!" } : x;
};

export function parseLiteral(raw: string): Val {
  const s = raw.trim();
  if (s === "") return null;
  const m = /^([-+]?[\d,]*\.?\d+(?:e[-+]?\d+)?)(%?)$/i.exec(s.replace(/,/g, ""));
  if (m) return Number(m[1]) / (m[2] ? 100 : 1);
  return s;
}

export class Evaluator {
  private cache = new Map<string, Val>();
  private stack = new Set<string>();
  private r: Resolver;
  constructor(r: Resolver) { this.r = r; }

  value(sheet: string | null, addr: string): Val {
    const key = `${sheet ?? ""}!${addr}`;
    if (this.cache.has(key)) return this.cache.get(key)!;
    if (this.stack.has(key)) return { err: "#CIRC!" };
    this.stack.add(key);
    let v: Val;
    const raw = this.r.raw(sheet, addr);
    if (raw !== undefined && raw.trim() !== "") {
      if (raw.trim().startsWith("=")) {
        try { v = this.evalNode(parse(raw.trim().slice(1)), sheet); }
        catch (e) { v = { err: (e as Error).message.startsWith("#") ? (e as Error).message : "#VALUE!" }; }
      } else v = parseLiteral(raw);
    } else v = this.r.base(sheet, addr) ?? null;
    this.stack.delete(key);
    this.cache.set(key, v);
    return v;
  }

  private rangeVals(n: Extract<Node, { k: "range" }>, sheet: string | null): Val[] {
    const out: Val[] = [];
    for (let r = n.r1; r <= n.r2; r++) for (let c = n.c1; c <= n.c2; c++) out.push(this.value(n.sheet ?? sheet, toAddr(c, r)));
    return out;
  }

  private flat(args: Node[], sheet: string | null): Val[] {
    return args.flatMap((a) => (a.k === "range" ? this.rangeVals(a, sheet) : [this.evalNode(a, sheet)]));
  }

  private evalNode(n: Node, sheet: string | null): Val {
    switch (n.k) {
      case "num": return n.v;
      case "str": return n.v;
      case "ref": return this.value(n.sheet ?? sheet, toAddr(n.col, n.row));
      case "range": return { err: "#VALUE!" };
      case "pct": { const a = num(this.evalNode(n.a, sheet)); return isErr(a) ? a : a / 100; }
      case "un": { const a = num(this.evalNode(n.a, sheet)); return isErr(a) ? a : n.op === "-" ? -a : a; }
      case "bin": {
        const av = this.evalNode(n.a, sheet), bv = this.evalNode(n.b, sheet);
        if (n.op === "&") return `${isErr(av) ? "" : av ?? ""}${isErr(bv) ? "" : bv ?? ""}`;
        const a = num(av), b = num(bv);
        if (isErr(a)) return a;
        if (isErr(b)) return b;
        switch (n.op) {
          case "+": return a + b;
          case "-": return a - b;
          case "*": return a * b;
          case "/": return b === 0 ? { err: "#DIV/0!" } : a / b;
          case "^": { const r = Math.pow(a, b); return Number.isFinite(r) ? r : { err: "#NUM!" }; }
          case "=": return a === b;
          case "<>": return a !== b;
          case "<": return a < b;
          case ">": return a > b;
          case "<=": return a <= b;
          case ">=": return a >= b;
        }
        return { err: "#VALUE!" };
      }
      case "call": return this.call(n.name, n.args, sheet);
    }
  }

  private call(name: string, args: Node[], sheet: string | null): Val {
    const nums = (): number[] | ErrVal => {
      const out: number[] = [];
      for (const v of this.flat(args, sheet)) {
        if (isErr(v)) return v;
        if (typeof v === "number") out.push(v);
        else if (typeof v === "boolean") out.push(v ? 1 : 0);
      }
      return out;
    };
    const arg = (i: number, d?: number): number | ErrVal => (args[i] === undefined ? (d ?? { err: "#VALUE!" }) : num(this.evalNode(args[i], sheet)));
    const needs = (...xs: (number | ErrVal)[]): ErrVal | null => xs.find(isErr) as ErrVal | null ?? null;
    switch (name) {
      case "SUM": { const x = nums(); return isErr(x) ? x : x.reduce((a, b) => a + b, 0); }
      case "AVERAGE": { const x = nums(); return isErr(x) ? x : x.length ? x.reduce((a, b) => a + b, 0) / x.length : { err: "#DIV/0!" }; }
      case "MIN": { const x = nums(); return isErr(x) ? x : x.length ? Math.min(...x) : 0; }
      case "MAX": { const x = nums(); return isErr(x) ? x : x.length ? Math.max(...x) : 0; }
      case "COUNT": { const x = nums(); return isErr(x) ? x : x.length; }
      case "ABS": { const a = arg(0); return isErr(a) ? a : Math.abs(a); }
      case "SQRT": { const a = arg(0); return isErr(a) ? a : a < 0 ? { err: "#NUM!" } : Math.sqrt(a); }
      case "LN": { const a = arg(0); return isErr(a) ? a : a <= 0 ? { err: "#NUM!" } : Math.log(a); }
      case "LOG": { const a = arg(0), b = arg(1, 10); return needs(a, b) ?? Math.log(a as number) / Math.log(b as number); }
      case "EXP": { const a = arg(0); return isErr(a) ? a : Math.exp(a); }
      case "POWER": { const a = arg(0), b = arg(1); return needs(a, b) ?? Math.pow(a as number, b as number); }
      case "ROUND": { const a = arg(0), d = arg(1, 0); if (needs(a, d)) return needs(a, d)!; const f = Math.pow(10, d as number); return Math.round((a as number) * f) / f; }
      case "IF": { const c = this.evalNode(args[0], sheet); if (isErr(c)) return c; return truthy(c) ? (args[1] ? this.evalNode(args[1], sheet) : true) : (args[2] ? this.evalNode(args[2], sheet) : false); }
      case "AND": return this.flat(args, sheet).every(truthy);
      case "OR": return this.flat(args, sheet).some(truthy);
      case "NOT": return !truthy(this.evalNode(args[0], sheet));
      case "NPV": {
        const r = arg(0); if (isErr(r)) return r;
        const vals: number[] = [];
        for (const v of this.flat(args.slice(1), sheet)) { if (isErr(v)) return v; if (typeof v === "number") vals.push(v); }
        return vals.reduce((s, v, i) => s + v / Math.pow(1 + r, i + 1), 0);
      }
      case "IRR": {
        const x = nums(); if (isErr(x)) return x;
        const f = (r: number) => x.reduce((s, v, i) => s + v / Math.pow(1 + r, i), 0);
        let lo = -0.9999, hi = 10;
        if (f(lo) * f(hi) > 0) return { err: "#NUM!" };
        for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (f(lo) * f(m) <= 0) hi = m; else lo = m; }
        return (lo + hi) / 2;
      }
      case "PV": {
        const r = arg(0), n = arg(1), pmt = arg(2), fv = arg(3, 0), type = arg(4, 0); const e = needs(r, n, pmt, fv, type); if (e) return e;
        const [R, N, P, F, T] = [r, n, pmt, fv, type] as number[];
        return R === 0 ? -(P * N + F) : -(P * (1 + R * T) * (1 - Math.pow(1 + R, -N)) / R + F * Math.pow(1 + R, -N));
      }
      case "FV": {
        const r = arg(0), n = arg(1), pmt = arg(2), pv = arg(3, 0), type = arg(4, 0); const e = needs(r, n, pmt, pv, type); if (e) return e;
        const [R, N, P, V, T] = [r, n, pmt, pv, type] as number[];
        return R === 0 ? -(V + P * N) : -(V * Math.pow(1 + R, N) + P * (1 + R * T) * (Math.pow(1 + R, N) - 1) / R);
      }
      case "PMT": {
        const r = arg(0), n = arg(1), pv = arg(2), fv = arg(3, 0), type = arg(4, 0); const e = needs(r, n, pv, fv, type); if (e) return e;
        const [R, N, V, F, T] = [r, n, pv, fv, type] as number[];
        if (R === 0) return -(V + F) / N;
        return -(R * (V * Math.pow(1 + R, N) + F)) / ((1 + R * T) * (Math.pow(1 + R, N) - 1));
      }
    }
    return { err: "#NAME?" };
  }
}

const truthy = (v: Val) => !isErr(v) && v !== null && v !== 0 && v !== false && v !== "";

export function display(v: Val): string {
  if (isErr(v)) return v.err;
  if (v === null) return "";
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  return String(v);
}
