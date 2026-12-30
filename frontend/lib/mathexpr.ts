// Safe expression parser for the graph explorer. No eval: a small recursive-descent parser
// that compiles text such as "S*N(d1) - K*exp(-r*t)" into a function of named variables.
export type Env = Record<string, number>;
type Node = (e: Env) => number;

import { normCdf } from "./formula";

export const N = (x: number) => normCdf(x);

const FN: Record<string, (...a: number[]) => number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, exp: Math.exp, ln: Math.log, log: Math.log10, sqrt: Math.sqrt,
  abs: Math.abs, max: Math.max, min: Math.min, N, n: (x) => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI),
  pow: Math.pow, floor: Math.floor, ceil: Math.ceil, sign: Math.sign,
};
const CONST: Env = { pi: Math.PI, e: Math.E };

export class ParseError extends Error {}

export function compile(src: string): { f: Node; vars: string[] } {
  const s = src.replace(/\s+/g, "").replace(/\*\*/g, "^");
  let i = 0;
  const vars = new Set<string>();
  const peek = () => s[i];
  const eat = (c: string) => { if (s[i] === c) { i++; return true; } return false; };
  const expr = (): Node => {
    let a = term();
    for (;;) {
      if (eat("+")) { const l = a, r = term(); a = (e) => l(e) + r(e); }
      else if (eat("-")) { const l = a, r = term(); a = (e) => l(e) - r(e); }
      else return a;
    }
  };
  const term = (): Node => {
    let a = unary();
    for (;;) {
      if (eat("*")) { const l = a, r = unary(); a = (e) => l(e) * r(e); }
      else if (eat("/")) { const l = a, r = unary(); a = (e) => l(e) / r(e); }
      else if (peek() && /[A-Za-z(]/.test(peek())) { const l = a, r = unary(); a = (e) => l(e) * r(e); } // implicit 2x
      else return a;
    }
  };
  const unary = (): Node => {
    if (eat("-")) { const a = unary(); return (e) => -a(e); }
    if (eat("+")) return unary();
    return power();
  };
  const power = (): Node => {
    const b = atom();
    if (eat("^")) { const x = unary(); return (e) => Math.pow(b(e), x(e)); }
    return b;
  };
  const atom = (): Node => {
    const c = peek();
    if (c === undefined) throw new ParseError("Expression ends too early");
    if (eat("(")) { const a = expr(); if (!eat(")")) throw new ParseError("Missing )"); return a; }
    const num = s.slice(i).match(/^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?%?/i);
    if (num) { i += num[0].length; const v = parseFloat(num[0]) / (num[0].endsWith("%") ? 100 : 1); return () => v; }
    const id = s.slice(i).match(/^[A-Za-z_][A-Za-z_0-9]*/);
    if (id) {
      i += id[0].length;
      const name = id[0];
      if (eat("(")) {
        const fn = FN[name] ?? FN[name.toLowerCase()];
        if (!fn) throw new ParseError(`Unknown function ${name}`);
        const args: Node[] = [];
        if (!eat(")")) { do args.push(expr()); while (eat(",")); if (!eat(")")) throw new ParseError("Missing )"); }
        return (e) => fn(...args.map((a) => a(e)));
      }
      if (name in CONST) { const v = CONST[name]; return () => v; }
      vars.add(name);
      return (e) => (name in e ? e[name] : NaN);
    }
    throw new ParseError(`Unexpected "${c}"`);
  };
  const f = expr();
  if (i < s.length) throw new ParseError(`Unexpected "${s[i]}"`);
  return { f, vars: [...vars] };
}

// Several lines: "d1 = (ln(S/K)+(r+v^2/2)*t)/(v*sqrt(t))" defines a helper; other lines are curves in x.
export type Program = { curves: { label: string; f: (x: number, p: Env) => number }[]; params: string[]; error?: string };
export function program(text: string, xVar = "x"): Program {
  const lines: { name: string | null; f: Node; vars: string[] }[] = [];
  try {
    for (const raw of text.split(/\n|;/)) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const m = line.match(/^([A-Za-z_]\w*)\s*=(.*)$/);
      const { f, vars } = compile(m ? m[2] : line);
      lines.push({ name: m ? m[1] : null, f, vars });
    }
  } catch (e) { return { curves: [], params: [], error: (e as Error).message }; }
  const names = new Set(lines.map((l) => l.name).filter(Boolean) as string[]);
  const used = new Set(lines.flatMap((l) => l.vars));
  // a named line that another line uses is a helper; everything else is drawn
  const helpers = lines.filter((l) => l.name && used.has(l.name));
  const curves = lines.filter((l) => !(l.name && used.has(l.name))).map((l, k) => ({
    label: l.name ?? (lines.length === 1 ? "y" : `y${k + 1}`),
    f: (x: number, p: Env) => { const e: Env = { ...p, [xVar]: x }; for (const h of helpers) e[h.name!] = h.f(e); return l.f(e); },
  }));
  const params = [...used].filter((v) => v !== xVar && !names.has(v));
  return { curves, params };
}
