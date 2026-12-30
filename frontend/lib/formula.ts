// Spreadsheet formula engine: tokenizer, Pratt parser and evaluator with cycle detection.
// Supports cell refs (A1, $A$1, 'Sheet name'!A1), ranges (A1:B3), + - * / ^ & %, comparisons,
// and SUM AVERAGE STDEV.P STDEV.S MIN MAX COUNT ABS ROUND POWER SQRT LN LOG EXP PI NORM.S.DIST NORMSDIST NORM.S.INV IF AND OR NOT NPV IRR PV FV PMT.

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
      case "STDEV.P": case "STDEVP": case "STDEV.S": case "STDEV": {
        const x = nums(); if (isErr(x)) return x;
        const pop = name === "STDEV.P" || name === "STDEVP"; const n = x.length;
        if (n < (pop ? 1 : 2)) return { err: "#DIV/0!" };
        const m = x.reduce((a, b) => a + b, 0) / n;
        return Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (pop ? n : n - 1));
      }
      case "AVERAGE": { const x = nums(); return isErr(x) ? x : x.length ? x.reduce((a, b) => a + b, 0) / x.length : { err: "#DIV/0!" }; }
      case "MIN": { const x = nums(); return isErr(x) ? x : x.length ? Math.min(...x) : 0; }
      case "MAX": { const x = nums(); return isErr(x) ? x : x.length ? Math.max(...x) : 0; }
      case "COUNT": { const x = nums(); return isErr(x) ? x : x.length; }
      case "ABS": { const a = arg(0); return isErr(a) ? a : Math.abs(a); }
      case "SQRT": { const a = arg(0); return isErr(a) ? a : a < 0 ? { err: "#NUM!" } : Math.sqrt(a); }
      case "LN": { const a = arg(0); return isErr(a) ? a : a <= 0 ? { err: "#NUM!" } : Math.log(a); }
      case "LOG": { const a = arg(0), b = arg(1, 10); return needs(a, b) ?? Math.log(a as number) / Math.log(b as number); }
      case "EXP": { const a = arg(0); return isErr(a) ? a : Math.exp(a); }
      case "PI": return Math.PI;
      case "NORMSDIST": { const a = arg(0); return isErr(a) ? a : normCdf(a); }
      case "NORM.S.DIST": { const a = arg(0), c = arg(1, 1); if (needs(a, c)) return needs(a, c)!; return c ? normCdf(a as number) : Math.exp(-(a as number) * (a as number) / 2) / Math.sqrt(2 * Math.PI); }
      case "NORM.S.INV": { const p = arg(0); if (isErr(p)) return p; return p <= 0 || p >= 1 ? { err: "#NUM!" } : normInv(p); }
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

// Standard normal CDF, West (2005) "Better approximations to cumulative normal functions", double precision.
export function normCdf(x: number): number {
  const a = Math.abs(x);
  let c = 0;
  if (a <= 37) {
    const e = Math.exp(-a * a / 2);
    if (a < 7.07106781186547) {
      let b = 3.52624965998911e-2 * a + 0.700383064443688;
      b = b * a + 6.37396220353165; b = b * a + 33.912866078383; b = b * a + 112.079291497871; b = b * a + 221.213596169931; b = b * a + 220.206867912376;
      c = e * b;
      b = 8.83883476483184e-2 * a + 1.75566716318264;
      b = b * a + 16.064177579207; b = b * a + 86.7807322029461; b = b * a + 296.564248779674; b = b * a + 637.333633378831; b = b * a + 793.826512519948; b = b * a + 440.413735824752;
      c /= b;
    } else {
      let b = a + 0.65; b = a + 4 / b; b = a + 3 / b; b = a + 2 / b; b = a + 1 / b;
      c = e / b / 2.506628274631;
    }
  }
  return x > 0 ? 1 - c : c;
}

// Inverse standard normal, Acklam's rational approximation refined by one Halley step.
export function normInv(p: number): number {
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const lo = 0.02425;
  let x: number;
  if (p < lo) { const q = Math.sqrt(-2 * Math.log(p)); x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  else if (p <= 1 - lo) { const q = p - 0.5, r = q * q; x = (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1); }
  else { const q = Math.sqrt(-2 * Math.log(1 - p)); x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  const e = normCdf(x) - p, u = e * Math.sqrt(2 * Math.PI) * Math.exp(x * x / 2);
  return x - u / (1 + x * u / 2);
}
