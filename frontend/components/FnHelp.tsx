"use client";

// Spreadsheet functions this sheet understands, with syntax and a worked example. Click to insert.
import { useMemo, useState } from "react";

const FNS: [string, string, string, string][] = [
  ["SUM", "SUM(range)", "Adds numbers", "=SUM(B2:F2)"],
  ["AVERAGE", "AVERAGE(range)", "Arithmetic mean", "=AVERAGE(B5:U5)"],
  ["STDEV.P", "STDEV.P(range)", "Standard deviation of a whole population (divide by n)", "=STDEV.P(C5:V5)"],
  ["STDEV.S", "STDEV.S(range)", "Sample standard deviation (divide by n - 1)", "=STDEV.S(C5:V5)"],
  ["MIN", "MIN(range)", "Smallest value, for example the worst day", "=MIN(B5:U5)"],
  ["MAX", "MAX(range)", "Largest value", "=MAX(B2:F2)"],
  ["COUNT", "COUNT(range)", "How many numbers", "=COUNT(B5:U5)"],
  ["ABS", "ABS(x)", "Size without sign", "=ABS(B9-C9)"],
  ["ROUND", "ROUND(x, digits)", "Rounds, for example whole contracts", "=ROUND(B6,0)"],
  ["NORM.S.DIST", "NORM.S.DIST(z, TRUE)", "Standard normal: N(z) with TRUE, the density n(z) with FALSE. Black-Scholes uses N(d1), N(d2)", "=NORM.S.DIST(B12,TRUE)"],
  ["NORMSDIST", "NORMSDIST(z)", "Older name for the cumulative standard normal N(z)", "=NORMSDIST(B12)"],
  ["NORM.S.INV", "NORM.S.INV(p)", "z for a probability: 0.99 gives 2.326 for VaR, 0.25 gives a 25-delta point", "=NORM.S.INV(0.99)"],
  ["PI", "PI()", "The constant 3.14159…, for the normal density", "=1/SQRT(2*PI())"],
  ["SQRT", "SQRT(x)", "Square root: variance to volatility, daily to annual", "=SQRT(B11)*SQRT(252)"],
  ["POWER", "POWER(x, y)", "x to the power y; same as x^y", "=POWER(1+B3,5)"],
  ["EXP", "EXP(x)", "e to the x: continuous compounding", "=EXP(-B2*B3)"],
  ["LN", "LN(x)", "Natural log: log returns, ln(today / yesterday)", "=LN(C2/B2)"],
  ["LOG", "LOG(x, [base])", "Log in a base, 10 by default", "=LOG(100)"],
  ["NPV", "NPV(rate, range)", "Discounts each value one period further, starting at period 1. Add a time-0 flow outside it", "=B2+NPV(B1,C2:G2)"],
  ["IRR", "IRR(range)", "The rate at which the flows' NPV is zero. First flow is usually negative", "=IRR(B2:G2)"],
  ["PV", "PV(rate, nper, pmt, [fv])", "Present value of an annuity; returns a negative for positive payments", "=-PV(B1,10,5,100)"],
  ["FV", "FV(rate, nper, pmt, [pv])", "Future value", "=FV(B1,5,0,-100)"],
  ["PMT", "PMT(rate, nper, pv, [fv])", "Level payment that repays pv", "=-PMT(B1/12,360,B2)"],
  ["IF", "IF(test, then, else)", "Choose by condition, for example a trade rule", "=IF(ABS(B9)>2,\"Trade\",\"Wait\")"],
  ["AND", "AND(a, b, ...)", "True if all are true", "=AND(B2>0,B3>0)"],
  ["OR", "OR(a, b, ...)", "True if any is true", "=OR(B2>0,B3>0)"],
  ["NOT", "NOT(a)", "Flips true and false", "=NOT(B2>0)"],
];
const OPS: [string, string][] = [["+ - * /", "Arithmetic"], ["^", "Power: (1+r)^n"], ["B2:F2", "A range"], ["$B$2", "Fixed reference that does not move when copied"], ["> < >= <= = <>", "Comparisons for IF"]];

export default function FnHelp({ onInsert }: { onInsert: (name: string) => void }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const list = useMemo(() => FNS.filter(([n, s, d]) => !q || `${n} ${s} ${d}`.toLowerCase().includes(q.toLowerCase())), [q]);
  return (
    <div>
      <label htmlFor="fn-q" className="sr-only">Search functions</label>
      <input id="fn-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search, e.g. log, discount, worst"
        className="h-7 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 text-[12px]" />
      <ul className="mt-1.5 space-y-0.5">
        {list.map(([n, s, d, ex]) => (
          <li key={n}>
            <div className="flex items-center gap-1.5">
              <button onClick={() => setOpen(open === n ? null : n)} aria-expanded={open === n} className="flex-1 truncate rounded px-1 py-0.5 text-left text-[12px] hover:bg-[var(--hover)]">
                <span className="font-mono font-semibold">{n}</span> <span className="text-[var(--muted)]">{d.split(".")[0].split(",")[0]}</span></button>
              <button onClick={() => onInsert(n)} title={`Insert ${n}( into the selected cell`} className="shrink-0 rounded border border-[var(--line)] px-1.5 text-[11px] text-[var(--accent-ink)] hover:border-[var(--accent)]">Insert</button>
            </div>
            {open === n && <div className="fade-in mb-1 ml-1 border-l border-[var(--line-strong)] pl-2 text-[11.5px] leading-relaxed">
              <div className="font-mono">{s}</div><div className="text-[var(--ink-2)]">{d}.</div><div className="font-mono text-[var(--muted)]">{ex}</div></div>}
          </li>
        ))}
        {list.length === 0 && <li className="text-[12px] text-[var(--muted)]">No match. Try another word.</li>}
      </ul>
      <div className="mt-2 border-t border-[var(--line)] pt-1.5 text-[11.5px]">{OPS.map(([o, d]) => <div key={o} className="flex gap-2"><span className="w-24 shrink-0 font-mono">{o}</span><span className="text-[var(--muted)]">{d}</span></div>)}</div>
    </div>
  );
}
